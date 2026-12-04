// Reemplaza la generación de tarjetas dentro de loadDeployedTokens() en factory.js:
tokens.forEach((t) => {
    const ratioFormatted = Number(t.pegRatio) / 1e8;
    container.innerHTML += `
        <div class="card">
            <h3>${t.name} (${t.symbol})</h3>
            <p><strong>Paridad inicial:</strong> ${ratioFormatted} ABC</p>
            <p style="font-size: 0.82rem; word-break: break-all;"><strong>Contrato:</strong> ${t.tokenAddress}</p>
            <p style="font-size: 0.8rem; word-break: break-all;"><strong>Creador:</strong> ${t.creator}</p>
            
            <button onclick="selectForManage('${t.tokenAddress}')" style="margin-bottom: 10px;">
                ⚙️ Gestionar Quema / Rebase
            </button>
            <button onclick="importCustomToken('${t.tokenAddress}', '${t.symbol}')" style="background: #1e293b !important; color: #f7931a !important; border: 1px solid #f7931a;">
                🦊 Importar ${t.symbol} a Wallet
            </button>
        </div>
    `;
});

// Agrega esta función al final de factory.js:
async function importCustomToken(tokenAddress, tokenSymbol) {
    if (!window.ethereum) return alert("Instala MetaMask o una wallet compatible.");
    if (!ethers.isAddress(tokenAddress)) return alert("Dirección de token inválida.");

    try {
        await window.ethereum.request({
            method: "wallet_watchAsset",
            params: {
                type: "ERC20",
                options: {
                    address: tokenAddress,
                    symbol: tokenSymbol.slice(0, 11), // MetaMask limita símbolos a 11 caracteres
                    decimals: 18
                }
            }
        });
    } catch (error) {
        console.error("Error importando token personalizado:", error);
    }
}
