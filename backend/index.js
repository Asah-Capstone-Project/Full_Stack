import express from 'express';
import createApp from './src/app.js';
import config from './src/api/config.js';

// Entry Vercel: Vercel mendeteksi file ini dan menjalankannya sebagai Vercel Function
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);
app.use(createApp());

export default app;
