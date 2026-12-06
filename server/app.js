import mongoose from 'mongoose';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import api from './routes/api.js';
import {notFound,errorHandler} from './middleware/errors.js';
import {compressJson} from './middleware/compress.js';
import {rejectNegativeNumericInputs} from './middleware/numericValidation.js';

const app=express();
app.use(helmet({crossOriginResourcePolicy:{policy:'cross-origin'}}));
// Used for separately hosted production clients and direct API access.
// Local development normally uses Vite's same-origin /api proxy.
const explicitOrigins=(process.env.CLIENT_ORIGIN||'').split(',').map(x=>x.trim()).filter(Boolean);
const allowedOrigins=new Set(['http://localhost:5173','http://127.0.0.1:5173',...explicitOrigins]);
app.use(cors({
  origin(origin,callback){
    if(!origin || allowedOrigins.has(origin)) return callback(null,true);
    return callback(null,false);
  },
}));
app.use(compressJson());
app.use(express.json({limit:'1mb'}));
app.use(morgan('dev'));
app.use('/api/auth',rateLimit({windowMs:15*60*1000,max:60,standardHeaders:true,legacyHeaders:false}));
app.get('/api/health',(req,res)=>res.json({status:'ok',service:'FITNESSO API',database:mongoose.connection.readyState===1?'connected':'not_connected',databaseName:mongoose.connection.name||null}));
app.use('/api',rejectNegativeNumericInputs);
app.use('/api',(req,res,next)=>global.dbReady?next():res.status(503).json({message:'Something went wrong. Please try again later.'}));
app.use('/api',api);
app.use(notFound);
app.use(errorHandler);
export default app;
