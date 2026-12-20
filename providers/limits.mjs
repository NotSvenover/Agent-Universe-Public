import { CopilotClient } from '@microsoft/copilot-sdk';
import slots from '../src/ai/copilot-models.cjs';
const client = new CopilotClient({ mode: 'coding-agent' });
try {
  await client.start();
  const { quotaSnapshots: q } = await client.rpc.account.getQuota({});
  const entries = await client.listModels(),
    models = entries.map((m) => m.id);
  const noCostModels = entries.filter(slots.freeSlot).map((m) => m.id);
  console.log(JSON.stringify({ chat: q.chat, completions: q.completions, models, noCostModels }));
} finally {
  await client.stop();
}
