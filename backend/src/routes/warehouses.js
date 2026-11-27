const r=require('express').Router();const {protect,restrictTo,approvedSupplier}=require('../middleware/auth');const h=require('../middleware/asyncHandler');const v=require('../middleware/validate');const S=require('../utils/schemas');const c=require('../controllers/warehouseController');
const staff=[restrictTo('admin','supplier'),approvedSupplier],admin=restrictTo('admin');
const a=h(c);r.use(protect,admin);r.get('/',a.list);r.post('/',v(S.warehouse),a.create);r.put('/:id',v(S.warehouse),a.update);
module.exports=r;
