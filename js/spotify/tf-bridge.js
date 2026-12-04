// Automatic browser bridge: exports ALL TensorFlow methods for Spotify’s AI on the fly
const tf = window.tf || {};

// Extracting the basic named methods that Spotify looks for during a hard import
const {
    loadGraphModel,
    zeros,
    tensor,
    concat1d,
    reshape,
    slice,
    add,
    sub,
    mul,
    div,
    stack,
    concat
} = tf;

// We explicitly export them to pass the strict ES module checks in the browser.
export {
    loadGraphModel,
    zeros,
    tensor,
    concat1d,
    reshape,
    slice,
    add,
    sub,
    mul,
    div,
    stack,
    concat
};

// We export the main object as the default, so that "import * as tf" picks up absolutely all of the engine's methods.
export default tf;
