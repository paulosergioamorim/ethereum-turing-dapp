import { Test } from "forge-std/Test.sol";
import { Turing } from "./Turing.sol";

contract TuringTest is Test {
    Turing turing;
    address guestAddr;
    address ownerAddr;
    address teacherAddr;
    address user1Addr;
    string username1;
    string username2;

    function setUp() public {
        turing = new Turing();
        teacherAddr = turing.users(turing.teacher());
        username1 = turing.validUsernames()[1];
        user1Addr = turing.users(username1);
        username2 = turing.validUsernames()[2];
        guestAddr = address(0x1234);
        ownerAddr = turing.owner();
    }

    function test_ShouldChangeVoting() public {
        assertTrue(turing.voting(), "Should be voting on");
        vm.startPrank(ownerAddr);
        turing.votingOff();
        assertFalse(turing.voting(), "Should be voting off");
        turing.votingOn();
        assertTrue(turing.voting(), "Should be voting on");
    }

    function test_ShouldBeRejectByForbidden() public {
        vm.expectRevert("Forbidden()");
        vm.prank(user1Addr);
        turing.votingOn();
    }

    function test_ShouldBeCallByOwner() public {
        vm.expectCall(address(turing), abi.encodeCall(turing.votingOn, ()));
        vm.prank(ownerAddr);
        turing.votingOn();
    }

    function test_ShouldBeCallByTeacher() public {
        vm.expectCall(address(turing), abi.encodeCall(turing.votingOn, ()));
        vm.prank(teacherAddr);
        turing.votingOn();
    }

    function test_ShouldBeRejectByUnauthorizedInvalidTx() public {
        vm.expectRevert("Unauthorized(\"Invalid tx caller\")");
        vm.prank(guestAddr);
        turing.vote("roberta", 2);
    }

    function test_ShouldBeRejectByUnauthorizedInvalidUsername() public {
        vm.expectRevert("Unauthorized(\"Invalid username\")");
        vm.prank(user1Addr);
        turing.vote("guestAddr", 2);
    }

    function test_ShouldMintOneTuringAfter10Votes() public {
        if (turing.validUsernames().length <= 11) {
            return;
        }

        assertEq(turing.balanceOf(user1Addr), 0, "balance should be 0");

        vm.startPrank(user1Addr);

        for (uint256 i = 2; i <= 11; i++) {
            turing.vote(turing.validUsernames()[i], 1);
        }

        assertEq(turing.balanceOf(user1Addr), 1, "balance should be 1 after 10 votes");
    }

    function test_ShouldRevertWithInvalidTuringsMoreThan2() public {
        vm.expectRevert("InvalidTuringQuantity()");
        vm.prank(user1Addr);
        turing.vote(username2, 3);
    }

    function test_ShouldRevertWithInvalidTuringsMint0() public {
        vm.expectRevert("InvalidTuringQuantity()");
        vm.prank(user1Addr);
        turing.vote(username2, 0);
    }

    function test_ShouldRevertWithInvalidTuringsIssueToken() public {
        vm.expectRevert("InvalidTuringQuantity()");
        vm.prank(teacherAddr);
        turing.issueToken(username1, 0);
    }

    function test_ShouldMintOneTuring() public {
        address otherAddr = turing.users(username2);
        assertEq(turing.balanceOf(otherAddr), 0, "balance should be 0");
        vm.prank(user1Addr);
        turing.vote(username2, 1);
        assertEq(turing.balanceOf(otherAddr), 1, "balance should be 1");
    }

    function test_ShouldMintTwoTuring() public {
        address otherAddr = turing.users(username2);
        assertEq(turing.balanceOf(otherAddr), 0, "balance should be 0");
        vm.prank(user1Addr);
        turing.vote(username2, 2);
        assertEq(turing.balanceOf(otherAddr), 2, "balance should be 2");
    }

    function test_ShouldRevertWithSelfVote() public {
        vm.expectRevert("SelfVote()");
        vm.prank(user1Addr);
        turing.vote(username1, 1);
    }

    function test_ShouldRevertWithDuplicatedVote() public {
        vm.startPrank(user1Addr);
        turing.vote(username2, 1);
        vm.expectRevert("DuplicatedVote()");
        turing.vote(username2, 1);
    }

    function test_ShouldRevertWithVotingHasClosed() public {
        vm.startPrank(teacherAddr);
        turing.votingOff();
        vm.expectRevert("VotingHasClosed()");
        turing.vote(username2, 1);
    }

    function test_ShouldUpdateAddress() public {
        vm.startPrank(teacherAddr);
        assertEq(turing.addresses(guestAddr), "", "Should be empty to new address");

        turing.updateUser(username1, guestAddr);

        assertEq(turing.addresses(user1Addr), "", "Should invalided old address");
        assertEq(turing.users(username1), guestAddr, "Should update user address");
        assertEq(turing.addresses(guestAddr), username1, "Should update inverted table");
    }

    function test_ShouldRevertVoteForTeacher() public {
        vm.startPrank(user1Addr);
        string memory teacher = turing.teacher();
        vm.expectRevert("VoteForTeacher()");
        turing.vote(teacher, 1);
    }

    function test_ShouldPermitTeacherVote() public {
        vm.startPrank(teacherAddr);
        turing.vote(username1, 2);
        assertEq(turing.balanceOf(user1Addr), 2);
    }

    function test_ShouldRevertUnauthorizedOwnerVote() public {
        vm.startPrank(turing.owner());
        vm.expectRevert("Unauthorized(\"Invalid tx caller\")");
        turing.vote(username1, 2);
    }
}
