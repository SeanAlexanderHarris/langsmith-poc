import 'dotenv/config';
import Anthropic from '@anthropic-ai/sdk';
import { traceable } from 'langsmith/traceable';

// Debug: Check environment variables
console.log('Environment check:');
console.log(
  'ANTHROPIC_API_KEY:',
  process.env.ANTHROPIC_API_KEY ? 'Set ✓' : 'Not set ✗'
);
console.log(
  'LANGSMITH_API_KEY:',
  process.env.LANGSMITH_API_KEY ? 'Set ✓' : 'Not set ✗'
);
console.log('LANGSMITH_TRACING:', process.env.LANGSMITH_TRACING);
console.log('LANGSMITH_PROJECT:', process.env.LANGSMITH_PROJECT);
console.log('---');

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const retriever = traceable(
  async function retriever(query: string) {
    return ['The capital of Spain is Madrid.'];
  },
  { name: 'retriever' }
);

const rag = traceable(
  async function rag(question: string) {
    const docs = await retriever(question);

    const systemMessage =
      'Answer the users question using only the provided information below:\n\n' +
      docs.join('\n');

    const response = await anthropic.messages.create({
      model: 'claude-3-5-sonnet-20241022',
      max_tokens: 1024,
      system: systemMessage,
      messages: [{ role: 'user', content: question }],
    });
    return response;
  },
  {
    run_type: 'llm',
    name: 'prolific-poc',
    tags: ['prolific-poc'],
    metadata: { researcher: 'sean' },
  }
);

async function main() {
  try {
    const result = await rag('What is the capital of the Spain?');

    const answer =
      result.content[0]?.type === 'text'
        ? result.content[0].text
        : 'No response';

    // Give time for traces to be sent
    console.log('Waiting for traces to be sent...');
    await new Promise((resolve) => setTimeout(resolve, 2000));
    console.log('Done!');
  } catch (error) {
    console.error('Error:', error);
  }
}

if (require.main === module) {
  main().catch(console.error);
}
