const multer = require('multer'), path = require('path'), fs = require('fs'), crypto = require('crypto');
const AppError = require('../utils/AppError');
const DIR = path.join(__dirname, '../../uploads');
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
fs.mkdirSync(DIR, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({ destination: DIR, filename: (req, f, cb) => cb(null, crypto.randomBytes(12).toString('hex') + EXT[f.mimetype]) }),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (req, f, cb) => (EXT[f.mimetype] ? cb(null, true) : cb(new AppError('Only JPEG, PNG or WebP images are allowed', 400))),
}).single('image');
const MAGIC = { '.jpg': (b) => b[0] === 0xff && b[1] === 0xd8, '.png': (b) => b.slice(0, 4).toString('hex') === '89504e47', '.webp': (b) => b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP' };
module.exports = (req, res, next) => upload(req, res, (err) => {
  if (err) return next(err);
  if (!req.file) return next(new AppError('Choose an image file to upload', 400));
  const buf = Buffer.alloc(12); const fd = fs.openSync(req.file.path, 'r'); fs.readSync(fd, buf, 0, 12, 0); fs.closeSync(fd);
  if (!MAGIC[path.extname(req.file.filename)](buf)) { fs.unlinkSync(req.file.path); return next(new AppError('File content does not match an image type', 400)); }
  next();
});
