const r=require('express').Router();const {protect,restrictTo,approvedSupplier}=require('../middleware/auth');const h=require('../middleware/asyncHandler');const v=require('../middleware/validate');const S=require('../utils/schemas');const c=require('../controllers/productController');
const staff=[restrictTo('admin','supplier'),approvedSupplier],admin=restrictTo('admin');
const a=h(c);r.get('/',a.list);r.get('/categories',a.categories);r.post('/',protect,staff,v(S.productCreate),a.create);r.put('/:id',protect,staff,v(S.productUpdate),a.update);r.delete('/:id',protect,staff,a.deactivate);r.get('/:idOrSlug',a.get);
module.exports=r;
