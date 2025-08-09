require('dotenv').config();

console.log('Checking .env file...');
console.log('Current working directory:', process.cwd());
console.log('');

const required = [
  'ANTHROPIC_API_KEY',
  'LANGSMITH_API_KEY',
  'LANGSMITH_TRACING',
  'LANGSMITH_PROJECT'
];

let allSet = true;

required.forEach(key => {
  const value = process.env[key];
  const status = value ? '✓' : '✗';
  console.log(`${key}: ${status} ${value ? `(${value.substring(0, 8)}...)` : '(not set)'}`);
  if (!value) allSet = false;
});

console.log('');
if (allSet) {
  console.log('✅ All required environment variables are set!');
} else {
  console.log('❌ Some environment variables are missing. Make sure you have a .env file with the required values.');
  console.log('Copy .env.example to .env and fill in your API keys.');
}