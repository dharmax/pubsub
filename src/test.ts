import { PubSub } from './pubsub';
import { link } from './linker';

const assert = (condition: boolean, message: string) => {
    if (!condition) {
        console.error(`❌ FAILED: ${message}`);
        process.exit(1);
    } else {
        console.log(`✅ PASSED: ${message}`);
    }
};

const runTests = async () => {
    console.log("Starting PubSub Tests...");

    const dispatcher = new PubSub('Test Dispatcher');

    // Test 1: Basic Subscription and Publishing
    let receivedData = '';
    const handle = dispatcher.on('test:event', (event) => {
        receivedData = event.data;
        return true; // Stop propagation
    });

    dispatcher.trigger('tester', 'test:event', 'hello world');
    assert(receivedData === 'hello world', 'Basic subscription should receive data');

    // Test 2: Unsubscribe
    receivedData = '';
    dispatcher.off(handle);
    dispatcher.trigger('tester', 'test:event', 'should not receive');
    assert(receivedData === '', 'Unsubscribed handler should not receive events');

    // Test 3: Wildcard Verb
    let wildcardReceived = false;
    dispatcher.on('wildcard:*', () => {
        wildcardReceived = true;
        return true;
    });
    dispatcher.trigger('tester', 'wildcard:anything', 'data');
    assert(wildcardReceived, 'Wildcard verb should catch event');

    // Test 4: Once
    let onceCount = 0;
    dispatcher.once('once:event', () => {
        onceCount++;
        return true;
    });
    dispatcher.trigger('tester', 'once:event', 'data');
    dispatcher.trigger('tester', 'once:event', 'data');
    assert(onceCount === 1, 'Once handler should only trigger once');

    // Test 5: Async Trigger
    let asyncReceived = false;
    dispatcher.on('async:event', () => {
        asyncReceived = true;
        return true;
    });
    dispatcher.triggerAsync('tester', 'async:event', 'data');
    
    // Wait for async execution
    await new Promise(resolve => setTimeout(resolve, 10));
    assert(asyncReceived, 'Async trigger should eventually fire');

    // Test 6: Request/Response Pattern (isRequest)
    let isRequest = false;
    dispatcher.on('api:fetch-request', (event) => {
        isRequest = event.isRequest;
        return true;
    });
    dispatcher.trigger('tester', 'api:fetch-request', {});
    assert(isRequest, 'isRequest should be true for verbs ending in -request');

    // Test 7: Trace
    dispatcher.trace = true;
    assert(dispatcher.trace === true, 'Trace should be enabled');
    dispatcher.trigger('tester', 'trace:test', 'data');
    dispatcher.trace = false;

    // Test 8: Domain and Module Getters
    const scopedDispatcher = new PubSub('Scoped Dispatcher', 'clinical', 'prescriptions');
    assert(scopedDispatcher.domain === 'clinical', 'Dispatcher domain should be clinical');
    assert(scopedDispatcher.module === 'prescriptions', 'Dispatcher module should be prescriptions');

    let capturedDomain: string | undefined;
    let capturedModule: string | undefined;
    let capturedString = '';

    scopedDispatcher.on('order:create', (event) => {
        capturedDomain = event.domain;
        capturedModule = event.module;
        capturedString = event.toString();
        return true;
    });

    scopedDispatcher.trigger('DoctorOrderEntry', 'order:create', { orderId: 101 });
    assert(capturedDomain === 'clinical', 'Event domain getter should return dispatcher domain');
    assert(capturedModule === 'prescriptions', 'Event module getter should return dispatcher module');
    assert(capturedString.includes('[@clinical:prescriptions]'), 'Event toString should format domain and module prefix');

    // Test 9: Basic Link (Bridge Forwarding)
    const busA = new PubSub('Bus A', 'clinical', 'prescriptions');
    const busB = new PubSub('Bus B', 'clinical', 'pharmacy');

    let bridgedData: any = null;
    let bridgedDomain: string | undefined;
    busB.on('order:validated', (event) => {
        bridgedData = event.data;
        bridgedDomain = event.domain;
        return true;
    });

    link(busA, busB);
    busA.trigger('DoseCalc', 'order:validated', { drugName: 'Amoxicillin', doseMg: 500 });
    assert(bridgedData?.drugName === 'Amoxicillin', 'Linked event should forward data to target');
    assert(bridgedDomain === 'clinical', 'Bridged event domain should reflect target dispatcher');

    // Test 10: Link with Topic Filter
    const busC = new PubSub('Bus C');
    const busD = new PubSub('Bus D');

    let filteredReceived = false;
    let unfilteredReceived = false;
    busD.on('alert:fired', () => { filteredReceived = true; return true; });
    busD.on('debug:log', () => { unfilteredReceived = true; return true; });

    link(busC, busD, { topics: 'alert' });
    busC.trigger('src', 'alert:fired', {});
    busC.trigger('src', 'debug:log', {});
    assert(filteredReceived, 'Filtered topic should be forwarded');
    assert(!unfilteredReceived, 'Non-matching topic should NOT be forwarded');

    // Test 11: Link with Wildcard Topic Filter
    const busE = new PubSub('Bus E');
    const busF = new PubSub('Bus F');

    let wildcardTopicReceived = false;
    busF.on('order-check:run', () => { wildcardTopicReceived = true; return true; });

    link(busE, busF, { topics: 'order*' });
    busE.trigger('src', 'order-check:run', {});
    assert(wildcardTopicReceived, 'Wildcard topic filter should match prefix');

    // Test 12: Echo Protection on Bidirectional Link
    const busG = new PubSub('Bus G');
    const busH = new PubSub('Bus H');

    let echoCount = 0;
    busG.on('ping:pong', () => { echoCount++; return false; });
    busH.on('ping:pong', () => { echoCount++; return false; });

    link(busG, busH);
    link(busH, busG);
    busG.trigger('src', 'ping:pong', {});
    assert(echoCount === 2, 'Bidirectional link should deliver once per bus, no infinite loop (expected 2, got ' + echoCount + ')');

    // Test 13: Unlink
    const busI = new PubSub('Bus I');
    const busJ = new PubSub('Bus J');

    let unlinkReceived = false;
    busJ.on('test:event', () => { unlinkReceived = true; return true; });

    const unlink = link(busI, busJ);
    unlink();
    busI.trigger('src', 'test:event', {});
    assert(!unlinkReceived, 'Unlinked bridge should NOT forward events');

    // Test 14: Link with Predicate Filter
    const busK = new PubSub('Bus K');
    const busL = new PubSub('Bus L');

    let predicateData: any = null;
    busL.on('vitals:alert', (event) => { predicateData = event.data; return true; });

    link(busK, busL, { predicate: (e) => e.data?.severity === 'critical' });
    busK.trigger('monitor', 'vitals:alert', { severity: 'low' });
    assert(predicateData === null, 'Predicate filter should block non-matching events');
    busK.trigger('monitor', 'vitals:alert', { severity: 'critical' });
    assert(predicateData?.severity === 'critical', 'Predicate filter should pass matching events');

    console.log("All tests passed successfully!");
};

runTests().catch(err => {
    console.error("Test suite failed:", err);
    process.exit(1);
});
