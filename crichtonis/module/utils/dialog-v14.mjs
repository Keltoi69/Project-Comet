// FVTT V14 DialogV2 owns the one form. Preserve legacy service callback semantics
// while removing reliance on deprecated global Dialog and jQuery.
function contentForV2(content) {
  if (typeof content !== 'string') return content;
  return content.replace(/<form\b([^>]*)>/gi, '<div$1>').replace(/<\/form\s*>/gi, '</div>');
}
function nativeDialog() { return foundry.applications.api.DialogV2; }
function optionsForV2(options) {
  const userRender = options.render;
  return {
    ...options,
    content: contentForV2(options.content),
    render: (event, dialog) => {
      try { dialog?.bringToFront?.(); } catch (_err) { /* ignore if not attached yet */ }
      window.setTimeout(() => { try { dialog?.bringToFront?.(); } catch (_err) { /* ignore if closed */ } }, 0);
      if (typeof userRender === 'function') return userRender(event, dialog);
    }
  };
}
export const CricDialogV2 = {
  wait: options => nativeDialog().wait(optionsForV2(options)),
  prompt: options => nativeDialog().prompt(optionsForV2(options)),
  input: options => nativeDialog().input(optionsForV2(options)),
  confirm: options => nativeDialog().confirm(optionsForV2(options))
};
export function confirmCricDialog({title,content}) {
  return CricDialogV2.confirm({window:{title}, content, modal:true, rejectClose:false});
}
export function showCricDialog({title,content,buttons,default:defaultChoice,close}) {
  // Callbacks expect an array-like root but all elements are real DOM nodes.
  // Capture input while the form is still attached (not after the window closes).
  let selected=false;
  const translated=Object.entries(buttons).map(([action,button])=>({
    action,label:button.label,default:action===defaultChoice,
    callback:async(event,element,dialog)=>{
      const form=element.form ?? dialog.form;
      if(!form)throw Error('Crichtonis dialog form unavailable');
      const root=form.parentElement ?? {querySelector:selector=>selector==='form'?form:form.querySelector(selector)};
      const result=await button.callback?.([root]);
      selected=true;
      return result ?? action;
    }
  }));
  return CricDialogV2.wait({window:{title},content,buttons:translated,modal:true,rejectClose:false})
    .then(()=>{if(!selected)close?.();})
    .catch(error=>{console.error('Crichtonis | dialog failed',error);globalThis.ui?.notifications?.error?.('Crichtonis dialog could not be completed.');close?.();});
}
