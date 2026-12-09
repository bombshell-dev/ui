---
'@clack/ui': minor
---

Adds `HTMLTemplateElement` and [`template.content`](https://developer.mozilla.org/en-US/docs/Web/API/HTMLTemplateElement/content). Setting `innerHTML` on a template, or parsing markup that contains a `template`, now fills its contents instead of throwing `NotSupportedError`. `innerHTML` and `outerHTML` serialize a template's contents, not its children. Template contents belong to a separate document that is never rendered, so changes to them do not trigger a render.
