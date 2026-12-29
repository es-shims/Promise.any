'use strict';

var AggregateError = require('es-aggregate-error/polyfill')();

var assertArray = function (t, value, length, assertType) {
	t.ok(Array.isArray(value), 'value is an array');
	t.equal(value.length, length, 'length is ' + length);
	if (typeof assertType === 'function') {
		for (var i = 0; i < value.length; i += 1) {
			assertType(value[i]);
		}
	}
};

module.exports = function (any, t) {
	if (typeof Promise !== 'function') {
		return t.skip('No global Promise detected');
	}

	var a = {};
	var b = {};
	var c = {};

	t.test('empty iterable', function (st) {
		st.plan(2);
		any([]).then(
			function () { st.fail(); },
			function (error) {
				st.equal(error instanceof AggregateError, true, 'is an AggregateError');
				st.deepEqual(error.errors, []);
			}
		);
	});

	t.test('no promise values', function (st) {
		st.plan(1);
		any([a, b, c]).then(function (result) {
			st.deepEqual(result, a);
		});
	});

	t.test('all fulfilled', function (st) {
		st.plan(1);
		any([
			Promise.resolve(a),
			Promise.resolve(b),
			Promise.resolve(c)
		]).then(function (result) {
			st.deepEqual(result, a);
		});
	});

	t.test('all rejected', function (st) {
		st.plan(2);
		any([
			Promise.reject(a),
			Promise.reject(b),
			Promise.reject(c)
		]).then(
			function () { st.fail(); },
			function (error) {
				st.equal(error instanceof AggregateError, true, 'is an AggregateError');
				st.deepEqual(error.errors, [a, b, c]);
			}
		);
	});

	t.test('mixed', function (st) {
		st.plan(2);
		any([
			a,
			Promise.resolve(b),
			Promise.reject(c)
		]).then(function (result) {
			st.deepEqual(result, a);
		});

		any([
			Promise.reject(a),
			Promise.resolve(b),
			Promise.reject(c)
		]).then(function (result) {
			st.deepEqual(result, b);
		});
	});

	t.test('poisoned .then', function (st) {
		st.plan(1);
		var poison = new EvalError();
		var promise = new Promise(function () {});
		promise.then = function poisionedThen() { throw poison; };
		any([promise]).then(function () {
			st.fail('should not reach here');
		}, function (error) {
			st.equal(error, poison, 'error is whatever the poisoned then throws');
		});
	});

	var Subclass = (function () {
		try {
			// eslint-disable-next-line no-new-func
			return Function('class Subclass extends Promise { constructor(...args) { super(...args); this.thenArgs = []; } then(...args) { Subclass.thenArgs.push(args); this.thenArgs.push(args); return super.then(...args); } } Subclass.thenArgs = []; return Subclass;')();
		} catch (e) { /**/ }

		return false;
	}());
	t.test('inheritance', { skip: !Subclass }, function (st) {
		st.test('preserves correct subclass', function (s2t) {
			var promise = any.call(Subclass, [1]);
			s2t.ok(promise instanceof Subclass, 'promise is instanceof Subclass');
			s2t.equal(promise.constructor, Subclass, 'promise.constructor is Subclass');

			s2t.end();
		});

		st.test('invokes the subclass’ then', function (s2t) {
			Subclass.thenArgs.length = 0;

			var original = Subclass.resolve();
			assertArray(s2t, Subclass.thenArgs, 0);
			assertArray(s2t, original.thenArgs, 0);

			any.call(Subclass, [original]);

			assertArray(s2t, original.thenArgs, 1);
			assertArray(s2t, original.thenArgs[0], 2);
			assertArray(s2t, Subclass.thenArgs, 1);
			assertArray(s2t, Subclass.thenArgs[0], 2);

			s2t.end();
		});

		st.test('a subclass resolve can reject a plain value', function (s2t) {
			s2t.plan(4);
			var reason = 7;
			Subclass.resolve = function (value) {
				s2t.equal(this, Subclass, 'resolve is called with the subclass as receiver');
				s2t.equal(value, 1, 'resolve receives the original input');
				return Promise.reject(reason);
			};
			var result = any.call(Subclass, [1]);
			delete Subclass.resolve;

			result.then(function () { s2t.fail('should reject'); }, function (error) {
				s2t.ok(error instanceof AggregateError, 'is an AggregateError');
				s2t.deepEqual(error.errors, [reason]);
			});
		});

		st.test('reuses resolve and counts each rejection once, in input order', function (s2t) {
			s2t.plan(1);
			var rejectFirst;
			var rejectSecond;
			Subclass.resolve = function () {
				delete Subclass.resolve;
				return {
					then: function (fulfill, reject) {
						if (rejectFirst) {
							rejectSecond = reject;
						} else {
							rejectFirst = reject;
						}
					}
				};
			};
			var result = any.call(Subclass, ['first', 'second']);

			rejectSecond('second');
			rejectSecond('ignored');
			rejectFirst('first');
			result.then(function () { s2t.fail('should reject'); }, function (error) {
				s2t.deepEqual(error.errors, ['first', 'second']);
			});
		});

		st.test('closes the iterator if resolve throws', { skip: typeof Symbol !== 'function' || !Symbol.iterator }, function (s2t) {
			s2t.plan(3);
			var poison = new EvalError();
			var closed = false;
			var iterator = [1, 2][Symbol.iterator]();
			iterator['return'] = function () {
				closed = true;
				return {};
			};
			Subclass.resolve = function () { throw poison; };
			var result = any.call(Subclass, iterator);
			delete Subclass.resolve;

			s2t.equal(iterator.next().value, 2, 'stops iterating at the first error');
			s2t.ok(closed, 'the iterator was closed');
			result.then(function () { s2t.fail('should reject'); }, function (error) {
				s2t.equal(error, poison, 'rejects with the original error');
			});
		});
	});

	return t.comment('tests completed');
};
