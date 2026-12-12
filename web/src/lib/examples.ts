// The bundled examples: real logs recorded from the demo order service in
// examples/deploy (version 1, then version 2 under the same load). They are
// fetched when opened, not bundled into the page script.

import ordersV1 from '../examples/orders-v1.jsonl?url'
import ordersV2 from '../examples/orders-v2.jsonl?url'
import ordersDeploy from '../examples/orders-deploy.jsonl?url'
import workerV1 from '../examples/worker-v1.log?url'
import workerV2 from '../examples/worker-v2.log?url'
import { parseLine } from '@tidemark/core'
import type { Source } from './protocol.ts'

export interface Opened {
  sources: Source[]
  split: number | null
  labels: [string, string]
}

export interface Example {
  id: string
  title: string
  detail: string
  open: () => Promise<Opened>
}

async function text(url: string): Promise<string> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`The example could not be loaded (${res.status}).`)
  return res.text()
}

export const EXAMPLES: Example[] = [
  {
    id: 'orders',
    title: 'Order service, version 1 and version 2',
    detail: 'JSON lines from one minute of load on each version. Version 2 added a cart cache.',
    open: async () => {
      const [a, b] = await Promise.all([text(ordersV1), text(ordersV2)])
      return {
        sources: [{ name: 'orders-v1.jsonl', text: a }, { name: 'orders-v2.jsonl', text: b }],
        split: null,
        labels: ['orders-v1.jsonl', 'orders-v2.jsonl'],
      }
    },
  },
  {
    id: 'orders-deploy',
    title: 'Order service, one log across the deploy',
    detail: 'The same service as one file. Drag the change rule to move the split.',
    open: async () => {
      const t = await text(ordersDeploy)
      return { sources: [{ name: 'orders-deploy.jsonl', text: t }], split: deployMoment(t), labels: ['Before', 'After'] }
    },
  },
  {
    id: 'worker',
    title: 'Queue worker, version 1 and version 2',
    detail: 'Plain text logs from the worker beside the service. Nothing in it changed.',
    open: async () => {
      const [a, b] = await Promise.all([text(workerV1), text(workerV2)])
      return {
        sources: [{ name: 'worker-v1.log', text: a }, { name: 'worker-v2.log', text: b }],
        split: null,
        labels: ['worker-v1.log', 'worker-v2.log'],
      }
    },
  },
]

// The moment version 2 started: its "service starting" line.
function deployMoment(log: string): number | null {
  for (const line of log.split('\n')) {
    if (line.includes('service starting') && line.includes('"version": 2')) return parseLine(line).time
  }
  return null
}
