const r=require('express').Router();const {protect,restrictTo,approvedSupplier}=require('../middleware/auth');const h=require('../middleware/asyncHandler');const v=require('../middleware/validate');const S=require('../utils/schemas');const c=require('../controllers/orderController');
const staff=[restrictTo('admin','supplier'),approvedSupplier],admin=restrictTo('admin');
const a=h(c);r.use(protect);r.post('/',restrictTo('retailer'),v(S.orderCreate),a.create);r.get('/mine',restrictTo('retailer'),a.mine);r.get('/',staff,a.all);r.get('/:id',a.get);r.patch('/:id/status',staff,v(S.statusChange),a.setStatus);
module.exports=r;
