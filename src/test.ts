import { PubSub } from './pubsub';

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
    // We can't easily assert console output, but we can ensure no crash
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

    console.log("All tests passed successfully!");
};

runTests().catch(err => {
    console.error("Test suite failed:", err);
    process.exit(1);
});
