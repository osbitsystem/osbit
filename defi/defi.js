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
        isABC: true,
        isNative: false
    },
    {
        symbol: "BNB",
        name: "BNB Smart Chain",
        address: "NATIVE",
        logo: "logos/bnb.png",
        decimals: 18,
        isABC: false,
        isNative: true
    },
    {
        symbol: "USDT",
        name: "Tether USD (BSC)",
        address: "0x55d398326f99059fF775485246999027B3197955",
        logo: "logos/usdt.png",
        decimals: 18,
        isABC: false,
        isNative: false
    },
    {
        symbol: "BTCB",
        name: "Bitcoin BEP20",
        address: "0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c",
        logo: "logos/btc.png",
        decimals: 18,
        isABC: false,
        isNative: false
    },
    {
        symbol: "ETH",
        name: "Ethereum Token",
        address: "0x2170Ed0880ac9A755fd29B2688956BD959F933F8",
        logo: "logos/eth.png",
        decimals: 18,
        isABC: false,
        isNative: false
    }
    // Agrega aquí tus tokens creados en la fábrica (recuerda registrarlos con setFactoryToken en el Router):
    // { symbol: "ABCS", name: "ABCOIN Silver", address: "0x...", logo: "logos/abcs.png", decimals: 18, isABC: false, isNative: false }
];

// ==========================================================================
// LÓGICA DEL DEX BIDIRECCIONAL MULTITOKEN
// ==========================================================================
let provider, signer, userAddress;
let btcPriceUSD = 95000;
let activeAssetPriceUSD = 1; // Precio en USD del token externo seleccionado (USDT, BNB, ETH, etc.)
let fromToken = TOKEN_LIST[2]; // Por defecto: USDT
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
    "function getAssetPriceUSD(address token) view returns (uint256)",
    "function swapTokenForABC(address tokenIn, uint256 amountIn) external",
    "function swapABCForToken(address tokenOut, uint256 abcAmountIn) external",
    "function buyABCWithBNB() external payable",
    "function sellABCForBNB(uint256 abcAmountIn) external"
];

// Conexión de Wallet
async function connectDefiWallet() {
    if (!window.ethereum) return alert("Por favor instala MetaMask o una wallet compatible con EVM.");

    try {
        provider = new ethers.BrowserProvider(window.ethereum);
        signer = await provider.getSigner();
        userAddress = await signer.getAddress();

        document.getElementById("walletBtn").innerText = "🟢 " + userAddress.slice(0, 6) + "..." + userAddress.slice(-4);
        document.getElementById("swapActionBtn").innerText = "Intercambiar";

        await syncOracleAndBalances();
    } catch (error) {
        console.error("Error conectando wallet:", error);
    }
}

// Sincroniza el precio de ABC (BTC) y el precio del activo externo seleccionado
async function syncOracleAndBalances() {
    if (!provider) return;

    try {
        // 1. Obtener precio de ABC desde el oráculo híbrido
        if (ABC_CONTRACT !== "TU_CONTRATO_ABCOIN_AQUI") {
            const abc = new ethers.Contract(ABC_CONTRACT, ABC_ABI, provider);
            const rawBtc = await abc.getBitcoinPrice();
            btcPriceUSD = Number(rawBtc) / 1e8;
        }
        document.getElementById("oracleBadge").innerText = `1 ABC = $${btcPriceUSD.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

        // 2. Obtener precio en vivo del token contraparte (el que no es ABC)
        const counterpart = fromToken.isABC ? toToken : fromToken;
        await fetchCounterpartPrice(counterpart);

        updateUI();
        await refreshBalances();
    } catch (e) {
        console.error("Error sincronizando oráculos:", e);
    }
}

async function fetchCounterpartPrice(tokenObj) {
    if (!provider || SWAP_ROUTER_CONTRACT === "TU_CONTRATO_SWAP_AQUI") {
        // Precios referenciales de respaldo si aún no se despliega el contrato
        if (tokenObj.symbol === "USDT") activeAssetPriceUSD = 1;
        else if (tokenObj.symbol === "BNB") activeAssetPriceUSD = 650;
        else if (tokenObj.symbol === "ETH") activeAssetPriceUSD = 3400;
        else if (tokenObj.symbol === "BTCB") activeAssetPriceUSD = btcPriceUSD;
        return;
    }

    try {
        if (tokenObj.isNative) {
            // Para BNB nativo usamos su equivalente WBNB en BSC para consultar precio si está registrado, o fallback
            const wbnbAddress = "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c";
            const router = new ethers.Contract(SWAP_ROUTER_CONTRACT, ROUTER_ABI, provider);
            const rawPrice = await router.getAssetPriceUSD(wbnbAddress);
            activeAssetPriceUSD = Number(rawPrice) / 1e8;
        } else {
            const router = new ethers.Contract(SWAP_ROUTER_CONTRACT, ROUTER_ABI, provider);
            const rawPrice = await router.getAssetPriceUSD(tokenObj.address);
            activeAssetPriceUSD = Number(rawPrice) / 1e8;
        }
    } catch (e) {
        console.warn(`No se pudo leer precio on-chain para ${tokenObj.symbol}, usando fallback.`, e);
        if (tokenObj.symbol === "USDT") activeAssetPriceUSD = 1;
        if (tokenObj.symbol === "BNB") activeAssetPriceUSD = 650;
        if (tokenObj.symbol === "ETH") activeAssetPriceUSD = 3400;
        if (tokenObj.symbol === "BTCB") activeAssetPriceUSD = btcPriceUSD;
    }
}

// Consulta saldos reales (soporta tanto BNB nativo como tokens BEP-20)
async function refreshBalances() {
    if (!userAddress || !provider) return;

    try {
        // Saldo origen
        if (fromToken.isNative) {
            const bal = await provider.getBalance(userAddress);
            document.getElementById("fromBalance").innerText = `Saldo: ${Number(ethers.formatEther(bal)).toFixed(4)}`;
        } else if (ethers.isAddress(fromToken.address)) {
            const cFrom = new ethers.Contract(fromToken.address, ERC20_ABI, provider);
            const bFrom = await cFrom.balanceOf(userAddress);
            document.getElementById("fromBalance").innerText = `Saldo: ${Number(ethers.formatUnits(bFrom, fromToken.decimals)).toFixed(4)}`;
        }

        // Saldo destino
        if (toToken.isNative) {
            const bal = await provider.getBalance(userAddress);
            document.getElementById("toBalance").innerText = `Saldo: ${Number(ethers.formatEther(bal)).toFixed(4)}`;
        } else if (ethers.isAddress(toToken.address)) {
            const cTo = new ethers.Contract(toToken.address, ERC20_ABI, provider);
            const bTo = await cTo.balanceOf(userAddress);
            document.getElementById("toBalance").innerText = `Saldo: ${Number(ethers.formatUnits(bTo, toToken.decimals)).toFixed(4)}`;
        }
    } catch (e) {
        console.warn("Error leyendo saldos:", e);
    }
}

// Invertir dirección del intercambio (Token -> ABC  <=>  ABC -> Token)
async function flipTokens() {
    const temp = fromToken;
    fromToken = toToken;
    toToken = temp;

    document.getElementById("fromAmount").value = "";
    document.getElementById("toAmount").value = "";

    updateUI();
    await refreshBalances();
}

// Actualizar etiquetas, logos y tasa de cambio en pantalla
function updateUI() {
    document.getElementById("fromSymbol").innerText = fromToken.symbol;
    document.getElementById("fromLogo").src = fromToken.logo;

    document.getElementById("toSymbol").innerText = toToken.symbol;
    document.getElementById("toLogo").src = toToken.logo;

    const counterpart = fromToken.isABC ? toToken : fromToken;
    const tokensPerABC = activeAssetPriceUSD > 0 ? (btcPriceUSD / activeAssetPriceUSD) : 0;

    document.getElementById("rateText").innerText =
        `1 ABC = ${tokensPerABC.toLocaleString("en-US", { maximumFractionDigits: 6 })} ${counterpart.symbol}`;

    calculateQuote();
}

// Cálculo matemático exacto en vivo
function calculateQuote() {
    const amountIn = parseFloat(document.getElementById("fromAmount").value);
    const outInput = document.getElementById("toAmount");

    if (!amountIn || amountIn <= 0 || btcPriceUSD <= 0 || activeAssetPriceUSD <= 0) {
        outInput.value = "";
        return;
    }

    if (toToken.isABC) {
        // Comprando ABC con otro token: (amountIn * precioToken) / precioABC
        const abcOut = (amountIn * activeAssetPriceUSD) / btcPriceUSD;
        outInput.value = abcOut.toFixed(8);
    } else if (fromToken.isABC) {
        // Vendiendo ABC por otro token: (amountIn * precioABC) / precioToken
        const tokenOut = (amountIn * btcPriceUSD) / activeAssetPriceUSD;
        outInput.value = tokenOut.toFixed(6);
    }
}

// Modal de selección de tokens
function openTokenModal(side) {
    selectingSide = side;
    const container = document.getElementById("tokenListContainer");
    container.innerHTML = "";

    TOKEN_LIST.forEach((t, idx) => {
        const displayAddr = t.isNative ? "Nativo BSC" : `${t.address.slice(0, 6)}...${t.address.slice(-4)}`;
        container.innerHTML += `
            <div class="token-item" onclick="selectToken(${idx})">
                <div class="token-item-left">
statusEl.innerText = "❌ Transacción cancelada o error de liquidez/registro en el Router.";
} finally {
btn.disabled = false;
}
}
// Función auxiliar para aprobar tokens ERC-20/BEP-20 antes del swap
async function ensureTokenApproval(tokenAddress, amountWei, symbol, statusEl) {
const tokenContract = new ethers.Contract(tokenAddress, ERC20_ABI, signer);
statusEl.innerText = Paso 1/2: Verificando permiso de ${symbol}...;
const allowance = await tokenContract.allowance(userAddress, SWAP_ROUTER_CONTRACT);
if (allowance < amountWei) {
statusEl.innerText = Paso 1/2: Aprueba el uso de ${symbol} en MetaMask...;
const approveTx = await tokenContract.approve(SWAP_ROUTER_CONTRACT, amountWei);
await approveTx.wait();
}
}
${t.symbol}

${t.name}


${displayAddr}

`;
});
document.getElementById("tokenModal").style.display = "flex";
}
async function selectToken(index) {
const chosen = TOKEN_LIST[index];
const abcObj = TOKEN_LIST.find(t => t.isABC);
const defaultPair = TOKEN_LIST.find(t => t.symbol === "USDT") || TOKEN_LIST[1];
if (selectingSide === "from") {
fromToken = chosen;
toToken = chosen.isABC ? defaultPair : abcObj;
} else {
toToken = chosen;
fromToken = chosen.isABC ? defaultPair : abcObj;
}
 document.getElementById("tokenModal").style.display = "none";
const counterpart = fromToken.isABC ? toToken : fromToken;
await fetchCounterpartPrice(counterpart);
updateUI();
await refreshBalances();
}
function closeTokenModal(e) {
if (e.target.id === "tokenModal") {
document.getElementById("tokenModal").style.display = "none";
}
}
Token BEP-20 (USDT, ETH, BTCB o Token de Fábrica)
else if (fromToken.isABC) {
await ensureTokenApproval(fromToken.address, amountWei, "ABC", statusEl);
statusEl.innerText = ⏳ Intercambiando ABC por ${toToken.symbol}...;
tx = await routerContract.swapABCForToken(toToken.address, amountWei);
}
await tx.wait();
statusEl.innerText = "✅ ¡Intercambio completado con éxito!";
document.getElementById("fromAmount").value = "";
document.getElementById("toAmount").value = "";
await refreshBalances();
} catch (err) {
console.error(err);
statusEl.innerText = "❌ Transacción cancelada o error de liquidez/registro en el Router.";
} finally {
btn.disabled = false;
}
// Función auxiliar para aprobar tokens ERC-20/BEP-20 antes del swap
async function ensureTokenApproval(tokenAddress, amountWei, symbol, statusEl) {
const tokenContract = new ethers.Contract(tokenAddress, ERC20_ABI, signer);
statusEl.innerText = Paso 1/2: Verificando permiso de ${symbol}...;
const allowance = await tokenContract.allowance(userAddress, SWAP_ROUTER_CONTRACT);
if (allowance < amountWei) {
statusEl.innerText = Paso 1/2: Aprueba el uso de ${symbol} en MetaMask...;
const approveTx = await tokenContract.approve(SWAP_ROUTER_CONTRACT, amountWei);
await approveTx.wait();
}
}
}
