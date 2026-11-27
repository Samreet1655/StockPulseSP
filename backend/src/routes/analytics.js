const r=require('express').Router();const {protect,restrictTo,approvedSupplier}=require('../middleware/auth');const h=require('../middleware/asyncHandler');const v=require('../middleware/validate');const S=require('../utils/schemas');const c=require('../controllers/analyticsController');
const staff=[restrictTo('admin','supplier'),approvedSupplier],admin=restrictTo('admin');
const a=h(c);r.get('/',protect,staff,a.overview);
module.exports=r;
