const { v4: uuidv4 } = require('uuid');

function generateToken() {
  return uuidv4().replace(/-/g, '');
}

module.exports = { generateToken };
