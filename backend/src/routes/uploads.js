const r=require('express').Router();const {protect,restrictTo,approvedSupplier}=require('../middleware/auth');const up=require('../middleware/upload');const c=require('../controllers/uploadController');
r.post('/',protect,restrictTo('admin','supplier'),approvedSupplier,up,c.created);
module.exports=r;
