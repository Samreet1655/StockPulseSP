exports.created = (req, res) => res.status(201).json({ success: true, data: { url: `/uploads/${req.file.filename}` } });
