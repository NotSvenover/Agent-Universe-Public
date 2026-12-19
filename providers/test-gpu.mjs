import { getLlama } from 'node-llama-cpp';
for (const gpu of ['cuda', 'vulkan']) {
  try {
    let l = await getLlama({ gpu, build: 'never' });
    console.log(l.gpu);
    await l.dispose();
  } catch (e) {
    console.log(e.message.slice(0, 200));
  }
}
