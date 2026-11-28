const background = [
    "assets/background/background_1_dojo.webp",
    "assets/background/background_2_cyber_city.webp
];
const randomIndex = Math.floor(
    Math.random() * background.length
);

const selectedBackground =
    background[randomIndex];

const backgroundImage = new Image();

backgroundImage.src = selectedBackground;

backgroundImage.onload = () => {
    console.log("Background loaded!");
};