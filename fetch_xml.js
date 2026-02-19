async function getXml() {
    try {
        const res = await fetch('http://localhost:3001/api');
        const text = await res.text();
        const match = text.match(/<inputs>([\s\S]*?)<\/inputs>/);
        if (match) {
            console.log(match[1].substring(0, 2000)); // Log first 2000 chars of inputs
        } else {
            console.log("No inputs found or parsing error");
            console.log(text.substring(0, 500));
        }
    } catch (e) {
        console.error(e);
    }
}

getXml();
