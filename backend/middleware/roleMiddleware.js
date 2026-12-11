export function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ message: 'Please log in.' });
    if (!roles.includes(req.user.role)) return res.status(403).json({ message: 'You do not have access to this resource.' });
    next();
  };
}
