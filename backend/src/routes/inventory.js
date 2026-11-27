const r=require('express').Router();const {protect,restrictTo,approvedSupplier}=require('../middleware/auth');const h=require('../middleware/asyncHandler');const v=require('../middleware/validate');const S=require('../utils/schemas');const c=require('../controllers/inventoryController');
const staff=[restrictTo('admin','supplier'),approvedSupplier],admin=restrictTo('admin');
const a=h(c);r.use(protect);r.get('/summary',staff,a.summary);r.get('/low-stock',staff,a.lowStock);r.get('/products',staff,a.manageProducts);r.get('/recommendations',staff,a.recommendations);r.get('/movements',admin,a.movements);r.get('/products/:id/stock',admin,a.productStock);r.put('/products/:id/warehouses/:warehouseId',admin,v(S.stockSet),a.setWarehouseStock);
module.exports=r;
