// SPDX-License-Identifier: MIT
// Author: Paulo S. A. Mônico
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/utils/Strings.sol";

contract Turing is ERC20 {
    using Strings for string;

    address public immutable owner;
    string public teacher;
    bool public voting;
    string[] private _validUsernames;
    mapping(string => address) public users;
    mapping(address => string) public addresses;
    mapping(string => mapping(string => bool)) private hasVote;

    error Forbidden();
    error Unauthorized(string detail);
    error InvalidTuringQuantity();
    error VotingHasClosed();
    error DuplicatedVote();
    error AddressAlreadyTaken();
    error SelfVote();
    error VoteForTeacher();
    event VotingChanged();
    event VoteCast();

    function validUsernames() public view returns (string[] memory) {
        return _validUsernames;
    }

    function decimals() public view virtual override returns (uint8) {
        return 1;
    }

    function setUser(string memory username, address addr) private {
        _validUsernames.push(username);
        users[username] = addr;
        addresses[addr] = username;
    }

    constructor() ERC20("Turing", "TURING") {
        teacher = "roberta";
        setUser(teacher, 0x502542668aF09fa7aea52174b9965A7799343Df7);
        setUser("nome1", 0x70997970C51812dc3A010C7d01b50e0d17dc79C8);
        setUser("nome2", 0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC);
        setUser("nome3", 0x90F79bf6EB2c4f870365E785982E1f101E93b906);
        setUser("nome4", 0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65);
        setUser("nome5", 0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc);
        setUser("nome6", 0x976EA74026E726554dB657fA54763abd0C3a0aa9);
        setUser("nome7", 0x14dC79964da2C08b23698B3D3cc7Ca32193d9955);
        setUser("nome8", 0x23618e81E3f5cdF7f54C3d65f7FBc0aBf5B21E8f);
        setUser("nome9", 0xa0Ee7A142d267C1f36714E4a8F75612F20a79720);
        setUser("nome10", 0xBcd4042DE499D14e55001CcbB24a551F3b954096);
        setUser("nome11", 0x71bE63f3384f5fb98995898A86B02Fb2426c5788);
        setUser("nome12", 0xFABB0ac9d68B0B445fB7357272Ff202C5651694a);
        setUser("nome13", 0x1CBd3b2770909D4e10f157cABC84C7264073C9Ec);
        setUser("nome14", 0xdF3e18d64BC6A983f673Ab319CCaE4f1a57C7097);
        setUser("nome15", 0xcd3B766CCDd6AE721141F452C550Ca635964ce71);
        setUser("nome16", 0x2546BcD3c84621e976D8185a91A922aE77ECEc30);
        setUser("nome17", 0xbDA5747bFD65F08deb54cb465eB87D40e51B197E);
        setUser("nome18", 0xdD2FD4581271e230360230F9337D5c0430Bf44C0);
        setUser("nome19", 0x8626f6940E2eb28930eFb4CeF49B2d1F2C9C1199);
        owner = msg.sender;
        voting = true;
    }

    modifier authGuard() {
        if (addresses[msg.sender].equal("")) {
            revert Unauthorized("Invalid tx caller");
        }
        _;
    }

    modifier usernameGuard(string calldata username) {
        if (users[username] == address(0)) {
            revert Unauthorized("Invalid username");
        }
        _;
    }

    modifier adminGuard() {
        if (msg.sender != owner && msg.sender != users[teacher]) {
            revert Forbidden();
        }
        _;
    }

    function updateUser(
        string calldata username,
        address addr
    ) public adminGuard usernameGuard(username) {
        if (addr == address(0) || !addresses[addr].equal("")) {
            revert AddressAlreadyTaken();
        }

        address old = users[username];
        uint256 balance = balanceOf(old);

        delete addresses[old];
        users[username] = addr;
        addresses[addr] = username;

        if (balance > 0) {
            _transfer(old, addr, balance);
        }
    }

    function votingOn() public adminGuard {
        voting = true;
        emit VotingChanged();
    }

    function votingOff() public adminGuard {
        voting = false;
        emit VotingChanged();
    }

    function issueToken(
        string calldata username,
        uint256 turings
    ) public adminGuard usernameGuard(username) {
        if (turings == 0) {
            revert InvalidTuringQuantity();
        }

        address user = users[username];
        _mint(user, turings);
    }

    function vote(
        string calldata username,
        uint256 turings
    ) public authGuard usernameGuard(username) {
        if (!voting) {
            revert VotingHasClosed();
        }

        // (uint256)  1 => 0.1 Turing
        // (uint256) 20 => 2.0 Turing
        if (turings < 1 || turings > 20) {
            revert InvalidTuringQuantity();
        }

        string storage voter = addresses[msg.sender];

        if (voter.equal(username)) {
            revert SelfVote();
        }

        if (username.equal(teacher)) {
            revert VoteForTeacher();
        }

        if (hasVote[voter][username]) {
            revert DuplicatedVote();
        }

        _mint(users[username], turings);
        // mint 0.1 Turing to tx caller
        _mint(msg.sender, 1);
        hasVote[voter][username] = true;
        emit VoteCast();
    }
}
