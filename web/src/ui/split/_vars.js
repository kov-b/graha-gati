// Shared variables.
// the variables one module declares and another assigns: properties of one object, which any module can set
export const V = {
  ERASING: false,
  evHash: () => '',
  stripW: 0,
  bandKey: '',
  dayKey: '',
  pancKey: '',
  monthKey: '',
  natalKey: '',
  kKey: '',
  kAskLog: [],
  pwLast: null,
  // opened by a link to one part (/?open=…): no welcome page on top of what was
  // asked for; shell.js opens it and tidies the address
  fromIndex: (() => {
    try {
      return new URLSearchParams(location.search).has('open');
    } catch (e) {
      return false;
    }
  })(),
};
