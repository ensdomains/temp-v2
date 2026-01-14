// SPDX-License-Identifier: MIT
pragma solidity >=0.8.13;

/// @dev Minimal stub for ETHTLDResolver compatibility. The full bridge infrastructure was removed.
contract L1BridgeController {
    /// @notice Check if an address has specific root roles.
    /// @dev Always returns false since bridge functionality is removed.
    function hasRootRoles(uint256 /*roles*/, address /*target*/) external pure returns (bool) {
        return false;
    }
}
