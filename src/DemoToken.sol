// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
contract DemoToken is ERC20 {
    constructor(string memory name) ERC20(name, name) { _mint(msg.sender, 10000000); }
    /// @notice Demo tokens use four decimal places for classroom calculations.
    function decimals() public pure override returns(uint8) { return 4; }
}
