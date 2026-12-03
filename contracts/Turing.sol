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
        // 03/12
        setUser("paulosergio", 0x37d481f974E685af5A1F228b7A2B99B9C9f2B7cf);
        setUser("rodolfocontracts", 0x5DF398Ef6858187aDE9b9bF4D81591B4fa39e9c2);
        setUser("phquedevez", 0x9cc7e7e6684841C24e752B776A577bE542F9a5e5);
        setUser("jvsoares", 0xd84001fA288B4AF31A4E97033c990da1a81f7A93);
        setUser("conradosantos", 0xb301F43f71036B083E7f5D7393F04C75c55B203a);
        setUser("ray", 0x7525974A686ae221D505870F938A204420C830E1);
        setUser("gabrielzuany", 0x2cCc803D70694c743E28c111C256155f1b6E9848);
        setUser("gnoliveira", 0x37967B719e2f2c502786630e05715f64bb316291);
        setUser("rcarvalho", 0x8F6ed1246778124a4AeC526f57e198A587B3b6db);
        setUser("milena", 0x594a13Bf356dE3fDFA7b183e7dF6e0e0c4A88aCa);
        setUser("thaisbrandao", 0x5a6A2d497400d4c4d10c57ff891F4b2353fa13a6);
        setUser("marinabragatto", 0xDCb6bCf88360B77c717B2f01b2fB4aEBf4003447);
        // 08/12
        setUser("athilarodrigues", address(1)); // mock
        setUser("vspassamani", 0x1331eB43b169327db46f87Cb67A22D0a4a0a6ce7);
        setUser("ansouza", 0xBC1658FF7f09c44624a890F3e544A14aB425B3E0);
        setUser("rsaltoe", address(2)); // mock
        setUser("alinemanhaes", 0xaE722bF34670d7eCa4248BCa18660BbCeb3F665A);
        setUser("malu", 0x33B1f361A797a2Fb7651213e47dFa8179914a224);
        setUser("barbara", 0xAC68ce90aC57Ea3347e0ff013521B9eF91094418);
        setUser("raphael", 0xB9Eff82710e782a5cfd685176E9026828cFb0Bba);
        setUser("joaoloss", 0x5d31Dac7AB032374aD2DC57E9FB405c65CF954aC);
        setUser("arthurtosi", 0x0fCE0d45f03E65549CB25B7b81432Dd42c2537df);
        setUser("mzmurad", 0x9FDf0B126D0AdF7d177AC9Bc818A89ab85eeB36a);
        setUser("dosbrocco", 0x71678Ce4f9Ca92F74f1a629f9387BE0ca9F133ed);
        setUser("aquario", 0xCdA62843baE97e469C5bE821244421d7f43524E1);
        setUser("gabrielsenadc", 0x73Cd38ADC585785E05B6869aB3929e40B649DF11);
        // 10/12
        setUser("yurimutz", 0xE7dba95Cf0460310de0c5b204b9D9ac8Af2872bd);
        setUser("rafaelmatos", 0xb8EB4486b49Af8398fC6441C5CC4655Cd500ceDC);
        setUser("ngfreitas", 0x22aD7A0678ff1528eD936fA722470bd21982F6De);
        setUser("ricardomodenese", 0xFdD3A70A6D634f8f003Ad3B1Fe0DC84163ec6F57);
        setUser("kaioporemlevanto", 0x147E9Ec0fa3749850FE87fD3BeFE374eA1eF4730);
        setUser("emperim", 0x1AF864eA1EB8bE674a8D6b0D0863303d252e37F3);
        setUser("pars", 0x031C2c8F31d7ECFF213581bF70cB208a05766F6a);
        setUser("gbsarti", 0x6CF293142Ee01Abd5F647Ad17369c5b891D68db8);
        setUser("jcquadros", 0xe050AF79F810fcC80cE2333E43Bd2987d7A1A51D);
        setUser("aureaoliveira", address(7)); // mock
        setUser("phbravim", 0xCDa4cfBb7e21F7489154EE22a93288b7BEd35350);
        setUser("arthurmaciel", 0x4A5aC3b1Cb0DfBd8589A7167CbdF8e8425c88537);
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
