// SPDX-License-Identifier: MIT
// Author: Paulo S. A. Mônico
pragma solidity ^0.8.28;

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

    function test_ShouldMintZeroDotOneTuringAfterVote() public {
        assertEq(turing.balanceOf(user1Addr), 0, "balance should be 0");
        vm.startPrank(user1Addr);
        turing.vote(username2, 20);
        assertEq(turing.balanceOf(user1Addr), 1, "balance should be 1 after one vote");
    }

    function test_ShouldRevertWithInvalidTuringsMoreThan20() public {
        vm.expectRevert("InvalidTuringQuantity()");
        vm.prank(user1Addr);
        turing.vote(username2, 21);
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

    function test_ShouldKeepBalanceAfterUpdateUser() public {
        vm.startPrank(teacherAddr);
        turing.issueToken(username1, 10);
        assertEq(turing.balanceOf(user1Addr), 10, "balance should be 10 before update");

        turing.updateUser(username1, guestAddr);

        assertEq(turing.balanceOf(user1Addr), 0, "old address should be emptied");
        assertEq(turing.balanceOf(guestAddr), 10, "new address should receive balance");
    }

    function test_ShouldRevertUpdateUserWithTakenAddress() public {
        address takenAddr = turing.users(username2);
        vm.expectRevert("AddressAlreadyTaken()");
        vm.prank(teacherAddr);
        turing.updateUser(username1, takenAddr);
    }

    function test_ShouldRevertUpdateUserWithZeroAddress() public {
        vm.expectRevert("AddressAlreadyTaken()");
        vm.prank(teacherAddr);
        turing.updateUser(username1, address(0));
    }

    function test_ShouldKeepVoteHistoryAfterUpdateUser() public {
        vm.prank(user1Addr);
        turing.vote(username2, 1);

        vm.prank(teacherAddr);
        turing.updateUser(username1, guestAddr);

        vm.expectRevert("DuplicatedVote()");
        vm.prank(guestAddr);
        turing.vote(username2, 1);
    }

    function test_ShouldRejectOldAddressAfterUpdateUser() public {
        vm.prank(teacherAddr);
        turing.updateUser(username1, guestAddr);

        vm.expectRevert("Unauthorized(\"Invalid tx caller\")");
        vm.prank(user1Addr);
        turing.vote(username2, 1);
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
