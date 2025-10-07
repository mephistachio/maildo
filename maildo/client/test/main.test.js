
import { escapeHtml, validateEditor } from '../main.js';

describe('Client Utility Functions', () => {
  test('escapeHtml escapes HTML tags', () => {
    expect(escapeHtml('<div>Test</div>')).toBe('&lt;div&gt;Test&lt;/div&gt;');
    expect(escapeHtml('plain')).toBe('plain');
  });

  test('validateEditor returns false for empty title', () => {
    document.body.innerHTML = '<input id="editor-title" value="">';
    expect(validateEditor()).toBe(false);
  });

  test('validateEditor returns true for non-empty title', () => {
    document.body.innerHTML = '<input id="editor-title" value="Title">';
    expect(validateEditor()).toBe(true);
  });
});
