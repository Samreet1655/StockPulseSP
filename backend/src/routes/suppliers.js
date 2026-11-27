const r=require('express').Router();const {protect,restrictTo,approvedSupplier}=require('../middleware/auth');const h=require('../middleware/asyncHandler');const v=require('../middleware/validate');const S=require('../utils/schemas');const c=require('../controllers/supplierController');
const a=h(c);r.use(protect,restrictTo('admin'));r.get('/',a.list);r.patch('/:id/status',v(S.supplierStatus),a.setStatus);
module.exports=r;
