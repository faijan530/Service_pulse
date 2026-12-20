export function createUsageController(usageService) {
  return {
    getDashboard(req, res, next) {
      try {
        res.json(usageService.getDashboard(req.query));
      } catch (error) {
        next(error);
      }
    },
  };
}
