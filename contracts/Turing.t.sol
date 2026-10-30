import { Test } from "forge-std/Test.sol";
import { Turing } from "./Turing.sol";

contract TuringTest is Test {
    Turing turing;
    address teacher;
    string commonUsername;
    address commonUser;
    string otherUsername;
    address guest;
    address owner;

    function setUp() public {
        turing = new Turing();
        teacher = turing.users("roberta");
        commonUsername = "nome1";
        commonUser = turing.users("nome1");
        otherUsername = "nome2";
        guest = address(0x1234);
        owner = turing.owner();
    }

    function test_ShouldChangeVoting() public {
        assertTrue(turing.voting(), "Should be voting on");
        vm.startPrank(owner);
        turing.votingOff();
        assertFalse(turing.voting(), "Should be voting off");
        turing.votingOn();
        assertTrue(turing.voting(), "Should be voting on");
    }

    function test_ShouldBeRejectByForbidden() public {
        vm.expectRevert("Forbidden()");
        vm.prank(commonUser);
        turing.votingOn();
    }

    function test_ShouldBeCallByOwner() public {
        vm.expectCall(address(turing), abi.encodeCall(turing.votingOn, ()));
        vm.prank(owner);
        turing.votingOn();
    }

    function test_ShouldBeCallByTeacher() public {
        vm.expectCall(address(turing), abi.encodeCall(turing.votingOn, ()));
        vm.prank(teacher);
        turing.votingOn();
    }

    function test_ShouldBeRejectByUnauthorizedInvalidTx() public {
        vm.expectRevert("Unauthorized(\"Invalid tx caller\")");
        vm.prank(guest);
        turing.vote("roberta", 2);
    }

    function test_ShouldBeRejectByUnauthorizedInvalidUsername() public {
        vm.expectRevert("Unauthorized(\"Invalid username\")");
        vm.prank(commonUser);
        turing.vote("guest", 2);
    }

    function test_ShouldMintOneTuringAfter10Votes() public {
        assertEq(turing.balanceOf(commonUser), 0, "balance should be 0");
        string[10] memory usernames = ["nome2", "nome3", "nome4", "nome5", "nome6", "nome7", "nome8", "nome9", "nome10", "nome11"];

        vm.startPrank(commonUser);

        for (uint256 i = 0; i < 10; i++) {
            turing.vote(usernames[i], 1);
        }

        assertEq(turing.balanceOf(commonUser), 1, "balance should be 1 after 10 votes");
    }

    function test_ShouldRevertWithInvalidTuringsMoreThan2() public {
        vm.expectRevert("InvalidTuringQuantity()");
        vm.prank(commonUser);
        turing.vote(otherUsername, 3);
    }

    function test_ShouldRevertWithInvalidTuringsMint0() public {
        vm.expectRevert("InvalidTuringQuantity()");
        vm.prank(commonUser);
        turing.vote(otherUsername, 0);
    }

    function test_ShouldRevertWithInvalidTuringsIssueToken() public {
        vm.expectRevert("InvalidTuringQuantity()");
        vm.prank(teacher);
        turing.issueToken(commonUsername, 0);
    }

    function test_ShouldMintOneTuring() public {
        address otherAddr = turing.users(otherUsername);
        assertEq(turing.balanceOf(otherAddr), 0, "balance should be 0");
        vm.prank(commonUser);
        turing.vote(otherUsername, 1);
        assertEq(turing.balanceOf(otherAddr), 1, "balance should be 1");
    }

    function test_ShouldRevertWithSelfVote() public {
        vm.expectRevert("SelfVote()");
        vm.prank(commonUser);
        turing.vote(commonUsername, 1);
    }

    function test_ShouldRevertWithDuplicatedVote() public {
        vm.startPrank(commonUser);
        turing.vote(otherUsername, 1);
        vm.expectRevert("DuplicatedVote()");
        turing.vote(otherUsername, 1);
    }

    function test_ShouldRevertWithVotingHasClosed() public {
        vm.startPrank(teacher);
        turing.votingOff();
        vm.expectRevert("VotingHasClosed()");
        turing.vote(otherUsername, 1);
    }

    function test_ShouldUpdateAddress() public {
        vm.startPrank(teacher);
        address newAddress = address(0x1234);
        assertEq(turing.addresses(newAddress), "", "Should be empty to new address");

        turing.updateUser(commonUsername, newAddress);

        assertEq(turing.addresses(commonUser), "", "Should invalided old address");
        assertEq(turing.users(commonUsername), newAddress, "Should update user address");
        assertEq(turing.addresses(newAddress), commonUsername, "Should update inverted table");
    }
}
