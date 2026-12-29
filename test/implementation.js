'use strict';

var test = require('tape');
var callBind = require('call-bind');

var any = require('../implementation');
var runTests = require('./tests');

var bound = callBind(any);

// eslint-disable-next-line no-shadow
var rebindable = function any(iterable) {
	return bound(typeof this === 'undefined' ? Promise : this, iterable);
};

test('as a function', function (t) {
	t.test('bad Promise/this value', function (st) {
		// eslint-disable-next-line no-useless-call
		st['throws'](function () { any.call(undefined, []); }, TypeError, 'undefined is not an object');

		// eslint-disable-next-line no-useless-call
		st['throws'](function () { any.call(null, []); }, TypeError, 'null is not an object');
		st.end();
	});

	// Older native implementations can add a hole to errors for synchronous rejections.
	t.test('a synchronous repeated rejection contributes one reason', function (st) {
		st.plan(1);
		var Custom = function (executor) { return new Promise(executor); };
		Custom.resolve = function (value) {
			return {
				then: function (fulfill, reject) {
					reject(value);
					reject('ignored');
				}
			};
		};

		any.call(Custom, ['first', 'second']).then(function () { st.fail('should reject'); }, function (error) {
			st.deepEqual(error.errors, ['first', 'second']);
		});
	});

	runTests(rebindable, t);

	t.end();
});
