/*
 * Налаштування сайту «ДНК блогу».
 * Тут можна змінити посилання, ціни й відео без правок у верстці.
 * Порожній рядок "" означає, що посилання ще немає.
 */
window.SITE_CONFIG = {
  // Куди ведуть кнопки «Зареєструватися», «Зайняти місце», «Обрати тариф», «Купити курс».
  // "#tariffs" — прокрутка до блоку тарифів на цій сторінці.
  mainCta: "#tariffs",

  // Посилання на оплату тарифів
  tariffs: {
    reels:  { buy: "", book: "", price: "€290",  priceLater: "" },
    promax: { buy: "", book: "", price: "€690",  priceLater: "" },
    ultra:  { buy: "", book: "", price: "€2990", priceLater: "" }
  },

  // Відео «Звернення до всіх експертів України»: MP4-файл, YouTube або Vimeo
  appealVideo: "",

  // Відеовідгуки, текстові відгуки й кейси студентів — у файлі reviews.js

  // Соцмережі й контакти
  telegram: "https://t.me/katerynaborysenko1",          // «Telegram» у футері та іконка в шапці
  telegramAgent: "https://t.me/agentplitkarka",     // кнопка «Телеграм — агент Пліткарки»
  telegramReviews: "https://t.me/+tqjQB4FRrUc2ZjYy",   // банер «Телеграм-канал з відгуками»
  instagram: "https://www.instagram.com/kateryna_borysenko/",
  email: "vkurse.marketing@gmail.com",

  // Документи у футері
  offer: "",             // Договір оферти
  privacy: ""            // Політика конфіденційності
};
