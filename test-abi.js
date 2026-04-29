const { ethers } = require("ethers");

const ABI = [
  "function mintTickets(uint256 eventId, address to, uint256 count, uint256 maxResales, uint256 maxResalePrice) external"
];

// Test if ABI is valid
try {
  const iface = new ethers.Interface(ABI);
  console.log("✅ ABI is valid!");
  console.log("Function signature:", iface.getFunction("mintTickets").format());
} catch (error) {
  console.error("❌ ABI error:", error.message);
}