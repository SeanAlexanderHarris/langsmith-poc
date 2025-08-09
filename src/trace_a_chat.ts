import 'dotenv/config';
import Anthropic from '@anthropic-ai/sdk';
import { traceable, getCurrentRunTree } from 'langsmith/traceable';
import { Client } from 'langsmith';
import { wrapSDK } from 'langsmith/wrappers';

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

// Config used for this example
const langsmithProject = 'prolific-project-with-threads';
const threadId = 'prolific-thread-1';

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const client = wrapSDK(anthropic, {
  project_name: langsmithProject,
  metadata: { session_id: threadId },
});

const langsmithClient = new Client();

async function getThreadHistory(threadId: string, projectName: string) {
  // Filter runs by the specific thread and project
  const filterString = `and(in(metadata_key, ["session_id","conversation_id","thread_id"]), eq(metadata_value, "${threadId}"))`;

  // Only grab the LLM runs
  const runs = langsmithClient.listRuns({
    projectName: projectName,
    filter: filterString,
    runType: 'llm',
  });

  // Sort by start time to get the most recent interaction
  const runsArray = [];
  for await (const run of runs) {
    runsArray.push(run);
  }
  const sortedRuns = runsArray.sort(
    (a, b) =>
      new Date(b.start_time || 0).getTime() -
      new Date(a.start_time || 0).getTime()
  );

  // The current state of the conversation - adapt for Anthropic format
  if (sortedRuns.length === 0) {
    return [];
  }

  // Anthropic messages format
  const messages = [...sortedRuns[0].inputs.messages];

  // Add the assistant's response from the output
  if (sortedRuns[0].outputs?.content?.[0]?.text) {
    messages.push({
      role: 'assistant',
      content: sortedRuns[0].outputs.content[0].text,
    });
  }

  return messages;
}

const chatPipeline = traceable(
  async (
    question: string,
    options: {
      getChatHistory?: boolean;
    } = {}
  ) => {
    const { getChatHistory = false } = options;

    let messages = [];
    // Whether to continue an existing thread or start a new one
    if (getChatHistory) {
      const runTree = await getCurrentRunTree();
      const historicalMessages = await getThreadHistory(
        runTree.extra.metadata.session_id,
        runTree.project_name
      );
      messages = [...historicalMessages, { role: 'user', content: question }];
    } else {
      messages = [{ role: 'user', content: question }];
    }

    // Invoke the model using Anthropic
    const response = await client.messages.create({
      model: 'claude-3-5-sonnet-20241022',
      max_tokens: 1024,
      messages: messages,
    });

    return response.content[0]?.type === 'text'
      ? response.content[0].text
      : 'No response';
  },
  {
    name: 'Chat Bot',
    project_name: langsmithProject,
    metadata: { session_id: threadId },
  }
);

async function main() {
  try {
    // Start the conversation
    const response1 = await chatPipeline('Hi, my name is Bob');
    console.log('First response:', response1);

    // Continue the conversation with history
    const response2 = await chatPipeline('What is my name?', {
      getChatHistory: true,
    });
    console.log('Second response:', response2);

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
