// ==========================================================================
// CONFIGURACIÓN DE CONTRATOS E IMÁGENES (EDITA ESTA LISTA CUANDO QUIERAS)
// ==========================================================================
const ABC_CONTRACT = "TU_CONTRATO_ABCOIN_AQUI";
const SWAP_ROUTER_CONTRACT = "TU_CONTRATO_SWAP_AQUI";

// Lista de tokens habilitados para intercambiar con ABC y viceversa
const TOKEN_LIST = [
    {
        symbol: "ABC",
        name: "ABCOIN",
        address: ABC_CONTRACT,
        logo: "logos/abc.png",
        decimals: 18,
        isABC: true
    },
    {
        symbol: "USDT",
        name: "Tether USD (BSC)",
        address: "0x55d398326f99059fF775485246999027B3197955",
        logo: "logos/usdt.png",
        decimals: 18,
        isABC: false
    },
    {
        symbol: "BTCB",
        name: "Bitcoin BEP20",
        address: "0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c",
        logo: "logos/btc.png",
        decimals: 18,
        isABC: false
    },
    {
        symbol: "ETH",
        name: "Ethereum Token",
        address: "0x2170Ed0880ac9A755fd29B2688956BD959F933F8",
        logo: "logos/eth.png",
        decimals: 18,
        isABC: false
    }
    // Agrega aquí tus tokens creados en la fábrica:
    // { symbol: "ABCS", name: "ABCOIN Silver", address: "0x...", logo: "logos/abcs.png", decimals: 18, isABC: false }
];

// ==========================================================================
// LÓGICA DEL DEX BIDIRECCIONAL
// ==========================================================================
let provider, signer, userAddress;
let btcPriceUSD = 95000; // Se actualiza automáticamente con el oráculo
let fromToken = TOKEN_LIST[1]; // Por defecto: USDT
let toToken = TOKEN_LIST[0];   // Por defecto: ABC
let selectingSide = "from";

const ERC20_ABI = [
    "function balanceOf(address) view returns (uint256)",
    "function approve(address spender, uint256 amount) external returns (bool)",
    "function allowance(address owner, address spender) view returns (uint256)"
];

const ABC_ABI = [
    "function getBitcoinPrice() view returns (int256)"
];

const ROUTER_ABI = [
    "function buyABCWithUSDT(uint256 usdtAmount) external",
    "function sellABCForUSDT(uint256 abcAmount) external"
];

async function connectDefiWallet() {
    if (!window.ethereum) return alert("Instala MetaMask.");
    provider = new ethers.BrowserProvider(window.ethereum);
    signer = await provider.getSigner();
    userAddress = await signer.getAddress();

    document.getElementById("walletBtn").innerText = userAddress.slice(0, 6) + "..." + userAddress.slice(-4);
    document.getElementById("swapActionBtn").innerText = "Intercambiar";

    await syncOracleAndBalances();
}

async function syncOracleAndBalances() {
    if (!provider) return;
    try {
        if (ABC_CONTRACT !== "TU_CONTRATO_ABCOIN_AQUI") {
            const abc = new ethers.Contract(ABC_CONTRACT, ABC_ABI, provider);
            const raw = await abc.getBitcoinPrice();
            btcPriceUSD = Number(raw) / 1e8;
        }
        document.getElementById("oracleBadge").innerText = `BTC: $${btcPriceUSD.toLocaleString()}`;
        updateUI();
        await refreshBalances();
    } catch (e) {
        console.error(e);
    }
}

async function refreshBalances() {
    if (!userAddress) return;
    try {
        const cFrom = new ethers.Contract(fromToken.address, ERC20_ABI, provider);
        const cTo = new ethers.Contract(toToken.address, ERC20_ABI, provider);

        const [bFrom, bTo] = await Promise.all([
            cFrom.balanceOf(userAddress),
            cTo.balanceOf(userAddress)
        ]);

        document.getElementById("fromBalance").innerText = `Saldo: ${Number(ethers.formatUnits(bFrom, fromToken.decimals)).toFixed(4)}`;
        document.getElementById("toBalance").innerText = `Saldo: ${Number(ethers.formatUnits(bTo, toToken.decimals)).toFixed(4)}`;
    } catch (e) {
        console.warn("Asegúrate de configurar direcciones válidas en TOKEN_LIST.");
    }
}

// Invertir dirección (Token -> ABC  <=>  ABC -> Token)
function flipTokens() {
    const temp = fromToken;
    fromToken = toToken;
    toToken = temp;
    document.getElementById("fromAmount").value = "";
    document.getElementById("toAmount").value = "";
    updateUI();
    refreshBalances();
}

function updateUI() {
    document.getElementById("fromSymbol").innerText = fromToken.symbol;
    document.getElementById("fromLogo").src = fromToken.logo;

    document.getElementById("toSymbol").innerText = toToken.symbol;
    document.getElementById("toLogo").src = toToken.logo;

    document.getElementById("rateText").innerText = `1 ABC = $${btcPriceUSD.toLocaleString()} USD`;
    calculateQuote();
}

// Cálculo automático en ambas direcciones
function calculateQuote() {
    const amountIn = parseFloat(document.getElementById("fromAmount").value);
    const outInput = document.getElementById("toAmount");

    if (!amountIn || amountIn <= 0) {
        outInput.value = "";
        return;
    }

    if (toToken.isABC) {
        // Comprando ABC con otro token (ej. USDT -> ABC)
        outInput.value = (amountIn / btcPriceUSD).toFixed(8);
    } else if (fromToken.isABC) {
        // Vendiendo ABC por otro token (ej. ABC -> USDT)
        outInput.value = (amountIn * btcPriceUSD).toFixed(4);
    }
}

// Modal de selección de tokens
function openTokenModal(side) {
    selectingSide = side;
    const container = document.getElementById("tokenListContainer");
    container.innerHTML = "";

    TOKEN_LIST.forEach((t, idx) => {
        // Solo permitir pares contra ABC
        container.innerHTML += `
            <div class="token-item" onclick="selectToken(${idx})">
                <div class="token-item-left">
                    <img src="${t.logo}" onerror="this.src='https://cryptologos.cc'">
                    <div>
                        <strong>${t.symbol}</strong><br>
                        <small style="color:#98a1c0;">${t.name}</small>
                    </div>
                </div>
                <small style="color:#98a1c0;">${t.address.slice(0, 6)}...${t.address.slice(-4)}</small>
            </div>
        `;
    });

    document.getElementById("tokenModal").style.display = "flex";
}

function selectToken(index) {
    const chosen = TOKEN_LIST[index];
    const abcObj = TOKEN_LIST.find(t => t.isABC);

    if (selectingSide === "from") {
        fromToken = chosen;
        // Garantiza que el otro lado siempre sea ABC si elegiste un token externo
        toToken = chosen.isABC ? TOKEN_LIST[1] : abcObj;
    } else {
        toToken = chosen;
        fromToken = chosen.isABC ? TOKEN_LIST[1] : abcObj;
    }

    document.getElementById("tokenModal").style.display = "none";
    updateUI();
    refreshBalances();
}

function closeTokenModal(e) {
    if (e.target.id === "tokenModal") {
        document.getElementById("tokenModal").style.display = "none";
    }
}

// Ejecutar Intercambio (Bidireccional)
async function executeDefiSwap() {
    if (!signer) return connectDefiWallet();

    const amountStr = document.getElementById("fromAmount").value;
    if (!amountStr || parseFloat(amountStr) <= 0) return alert("Ingresa un monto válido.");

    const statusEl = document.getElementById("defiStatus");
    const btn = document.getElementById("swapActionBtn");
    btn.disabled = true;

    try {
        const amountWei = ethers.parseUnits(amountStr, fromToken.decimals);
        const tokenInContract = new ethers.Contract(fromToken.address, ERC20_ABI, signer);
        const routerContract = new ethers.Contract(SWAP_ROUTER_CONTRACT, ROUTER_ABI, signer);

        // 1. Aprobar token de entrada
        statusEl.innerText = `Paso 1/2: Aprobando ${fromToken.symbol}...`;
        const allowance = await tokenInContract.allowance(userAddress, SWAP_ROUTER_CONTRACT);
        if (allowance < amountWei) {
            const appTx = await tokenInContract.approve(SWAP_ROUTER_CONTRACT, amountWei);
            await appTx.wait();
        }

        // 2. Ejecutar intercambio según dirección
        statusEl.innerText = `Paso 2/2: Intercambiando ${fromToken.symbol} por ${toToken.symbol}...`;
        let tx;
        if (toToken.isABC) {
            tx = await routerContract.buyABCWithUSDT(amountWei);
        } else {
            tx = await routerContract.sellABCForUSDT(amountWei);
        }
        await tx.wait();

        statusEl.innerText = "✅ ¡Intercambio completado con éxito!";
        document.getElementById("fromAmount").value = "";
        document.getElementById("toAmount").value = "";
        await refreshBalances();
    } catch (err) {
        console.error(err);
        statusEl.innerText = "❌ Transacción cancelada o error de liquidez en el router.";
    } finally {
        btn.disabled = false;
    }
}
