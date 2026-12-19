// Routing and verdicts are restricted to the eligible models and supplied evidence.
function rank(models, complex) {
  return models.slice();
}
function needsImage(task) {
  return false;
}
function complete(e) {
  return false;
}
module.exports = { rank, needsImage, complete };
