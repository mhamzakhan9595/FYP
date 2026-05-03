// backend/test/abi-loader.js
const fs = require('fs');
const path = require('path');

function loadContractABI(contractName) {
    const artifactPath = path.join(__dirname, '../../artifacts/contracts', `${contractName}.sol`, `${contractName}.json`);
    
    if (!fs.existsSync(artifactPath)) {
        throw new Error(`Artifact not found: ${artifactPath}. Run 'npx hardhat compile' first.`);
    }
    
    const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
    return artifact.abi;
}

function getFunctionSelector(abi, functionName) {
    const fragment = abi.find(f => f.type === 'function' && f.name === functionName);
    if (!fragment) throw new Error(`Function ${functionName} not found in ABI`);
    
    const signature = `${functionName}(${fragment.inputs.map(i => i.type).join(',')})`;
    const ethers = require('ethers');
    return ethers.id(signature).slice(0, 10);
}

module.exports = { loadContractABI, getFunctionSelector };