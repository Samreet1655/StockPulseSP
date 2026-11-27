const r=require('express').Router();const {protect,restrictTo,approvedSupplier}=require('../middleware/auth');const h=require('../middleware/asyncHandler');const v=require('../middleware/validate');const S=require('../utils/schemas');const c=require('../controllers/replenishmentController');
const staff=[restrictTo('admin','supplier'),approvedSupplier],admin=restrictTo('admin');
const a=h(c);r.use(protect,staff);r.get('/',a.list);r.post('/',admin,v(S.replenishmentCreate),a.create);r.patch('/:id/status',v(S.statusChange),a.setStatus);
module.exports=r;
