'use strict';

var requirePromise = require('./requirePromise');

requirePromise();

var AggregateError = require('es-aggregate-error/polyfill')();
var Call = require('es-abstract/2023/Call');
var GetIterator = require('es-abstract/2023/GetIterator');
var GetPromiseResolve = require('es-abstract/2023/GetPromiseResolve');
var IteratorClose = require('es-abstract/2023/IteratorClose');
var IteratorStep = require('es-abstract/2023/IteratorStep');
var IteratorValue = require('es-abstract/2023/IteratorValue');
var NewPromiseCapability = require('es-abstract/2023/NewPromiseCapability');
var ThrowCompletion = require('es-abstract/2023/ThrowCompletion');
var GetIntrinsic = require('get-intrinsic');
var iterate = require('iterate-value');

var $iterator = GetIntrinsic('%Symbol.iterator%', true);
var oneElement = 1;

var iterateValues = function (iterable, visit) {
	if (!$iterator) {
		// Support legacy iterables provided by es6-shim.
		iterate(iterable, visit);
		return;
	}

	var iterator = GetIterator(iterable, 'sync');
	var next = IteratorStep(iterator);
	while (next) {
		var value = IteratorValue(next);
		try {
			visit(value);
		} catch (e) {
			IteratorClose(iterator, ThrowCompletion(e));
		}
		next = IteratorStep(iterator);
	}
};

module.exports = function any(iterable) {
	var C = this;
	var capability = NewPromiseCapability(C);
	var reject = capability['[[Reject]]'];
	var errors = [];
	// Count the iterator itself until all inputs have been visited.
	var remaining = oneElement;
	var decrementRemaining = function () {
		remaining -= oneElement;
		if (!remaining) {
			reject(new AggregateError(errors, 'Every promise rejected'));
		}
	};

	try {
		var promiseResolve = GetPromiseResolve(C);
		iterateValues(iterable, function (item) {
			var index = errors.length;
			errors[index] = void undefined;
			var itemPromise = Call(promiseResolve, C, [item]);
			var alreadyCalled = false;
			remaining += oneElement;
			itemPromise.then(capability['[[Resolve]]'], function (reason) {
				if (!alreadyCalled) {
					alreadyCalled = true;
					errors[index] = reason;
					decrementRemaining();
				}
			});
		});
		decrementRemaining();
	} catch (e) {
		reject(e);
	}
	return capability['[[Promise]]'];
};
