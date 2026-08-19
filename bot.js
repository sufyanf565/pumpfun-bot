const { Connection, Keypair, VersionedTransaction, PublicKey } = require('@solana/web3.js');
const { TOKEN_PROGRAM_ID } = require('@solana/spl-token');
const axios = require('axios');
const base58 = require('base-58');

const RPC = 'https://api.mainnet-beta.solana.com';
const connection = new Connection(RPC, 'confirmed');

const PRIVATE_KEY_BASE58 = '5Ss5fkdvhbCArjU4emNuoyjrDZ7oQhFkc13cANx7ELCoz2gGnGrD7YGZ8YBEZZDK7z8mG9d2nYepWjZoCQMX4E6h';
const secretKey = base58.decode(PRIVATE_KEY_BASE58);
const wallet = Keypair.fromSecretKey(secretKey);

console.log('✅ Wallet Connected:', wallet.publicKey.toBase58());
console.log('🚀 Bot Started on Render...');

const knownTokens = new Set();

async function sellToken(tokenMint, amount) {
    try {
        console.log('🔄 Selling', amount, 'of', tokenMint.slice(0,6)+'...');
        const headers = {
            'User-Agent': 'Mozilla/5.0',
            'Accept': 'application/json'
        };
        const quoteUrl = 'https://quote-api.jup.ag/v6/quote?inputMint=' + tokenMint + '&outputMint=So11111111111111111111111111111111111111112&amount=' + amount + '&slippageBps=500';
        const quoteRes = await axios.get(quoteUrl, { headers });
        const quote = quoteRes.data;

        const swapRes = await axios.post('https://quote-api.jup.ag/v6/swap', {
            quoteResponse: quote,
            userPublicKey: wallet.publicKey.toBase58(),
            wrapAndUnwrapSol: true
        }, { headers });
        const swapData = swapRes.data;

        const txBuf = Buffer.from(swapData.swapTransaction, 'base64');
        const tx = VersionedTransaction.deserialize(txBuf);
        tx.sign([wallet]);

        const sig = await connection.sendTransaction(tx);
        await connection.confirmTransaction(sig);
        console.log('✅ SOLD!', sig.slice(0,16));
    } catch (err) {
        console.log('❌ Sell Failed:', err.message);
    }
}

async function checkWallet() {
    try {
        const accounts = await connection.getTokenAccountsByOwner(
            wallet.publicKey,
            { programId: new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA') }
        );
        for (const acc of accounts.value) {
            const mint = new PublicKey(acc.account.data.slice(0,32)).toBase58();
            const bal = Number(acc.account.data.readBigUInt64LE(64));
            if (bal > 0 && mint !== 'So11111111111111111111111111111111111111112' && !knownTokens.has(mint)) {
                knownTokens.add(mint);
                console.log('🎯 New Token:', mint.slice(0,8));
                await sellToken(mint, bal);
            }
        }
    } catch (err) {
        console.log('⚠️ Monitor error:', err.message);
    }
}

console.log('⏳ Waiting for tokens...');
setInterval(checkWallet, 3000);
