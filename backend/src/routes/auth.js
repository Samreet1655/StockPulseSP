const r=require('express').Router();const {protect,restrictTo,approvedSupplier}=require('../middleware/auth');const h=require('../middleware/asyncHandler');const v=require('../middleware/validate');const S=require('../utils/schemas');const lim=require('../middleware/rateLimit');const c=require('../controllers/authController');
const admin=restrictTo('admin');const a=h(c);
r.post('/register',lim,v(S.register),a.register);r.post('/register-supplier',lim,v(S.registerSupplier),a.registerSupplier);r.post('/login',lim,v(S.login),a.login);
r.post('/forgot-password',lim,v(S.forgot),a.forgotPassword);r.post('/reset-password',lim,v(S.reset),a.resetPassword);
r.get('/me',protect,a.me);r.put('/profile',protect,v(S.profile),a.updateProfile);r.put('/password',protect,v(S.password),a.changePassword);r.get('/suppliers',protect,admin,a.suppliers);
module.exports=r;
