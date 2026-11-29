// Автоматический браузерный мост: экспортирует ВСЕ методы TensorFlow для ИИ Spotify на лету
const tf = window.tf || {};

// Извлекаем базовые именованные методы, которые Spotify ищет при жестком импорте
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

// Явно экспортируем их для прохождения строгой проверки ES-модулей в браузере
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

// Экспортируем основной объект по умолчанию, чтобы "import * as tf" подхватил вообще все методы движка
export default tf;
