// Draait alle e2e-tests in WebKit, de engine van Bluefy/Safari op iOS.
process.env.E2E_BROWSER = 'webkit';
require('./e2e.test.js');
