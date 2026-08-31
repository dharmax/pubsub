# PubSub Dispatcher

A lightweight pub‑sub system with **domain** and **module** support for events and a **stand‑alone linker** for bridging dispatchers.

## Installation

```bash
npm i @dharmax/pubsub
```

## Basic Usage

```ts
import dispatcher from '@dharmax/pubsub'

// simple event
dispatcher.trigger('tester', 'my-topic:my-verb', {msg: 'hello'})

// enable tracing
dispatcher.trace = true

// listener (returns true to stop further propagation)
const handle = dispatcher.on('my-topic:my-verb', e => {
  console.log(e.data.msg, e.origin)
  return true
})

// remove listener
dispatcher.off(handle)
```

## Dispatcher with Domain / Module

```ts
import { PubSub } from '@dharmax/pubsub'

// domain = "clinical", module = "prescriptions"
const clinical = new PubSub('Clinical', 'clinical', 'prescriptions')

clinical.on('order:create', e => {
  // e.domain === 'clinical', e.module === 'prescriptions'
  console.log(e.toString())
  return true
})

clinical.trigger('OrderService', 'order:create', {id: 42})
```

## Linking Dispatchers (Cross‑Domain / Cross‑Module)

```ts
import { link } from '@dharmax/pubsub/src/linker'
import { PubSub } from '@dharmax/pubsub'

// two independent dispatchers
const busA = new PubSub('Bus A', 'clinical', 'prescriptions')
const busB = new PubSub('Bus B', 'clinical', 'pharmacy')

// forward only "order:validated" events from A to B
const unlink = link(busA, busB, { topics: 'order', verbs: 'validated' })

busB.on('order:validated', e => {
  console.log('bridged', e.domain, e.module, e.data)
  return true
})

busA.trigger('DoseCalc', 'order:validated', {drug: 'Amox', dose: 500})
// → event reaches busB and prints the domain/module from busB

// remove the bridge
unlink()
```

The `link` function returns an **unlink** function to detach the bridge. It uses a global interceptor (`onAll`) and a `Set` to avoid infinite loops on bidirectional links.

## API Reference

- `new PubSub(name: string, domain?: string, module?: string)` – creates a dispatcher; `domain`/`module` are optional.
- `dispatcher.on(event: string, handler: (event, data) => boolean|void)` – subscribe.
- `dispatcher.once(event, handler)` – one‑time subscription.
- `dispatcher.off(handle)` – unsubscribe.
- `dispatcher.trigger(sender, eventOrTopic, dataOrVerb, data?)` – fire an event.
- `dispatcher.triggerAsync(...)` – async fire.
- `dispatcher.onAll(handler)` – internal hook used by the linker; registers a callback for **every** published event.
- `link(source: PubSub, target: PubSub, filter?: BridgeFilter): () => void` – bridge events; `filter` may contain `topics`, `verbs`, `predicate`.

## License

MIT © dharmax
