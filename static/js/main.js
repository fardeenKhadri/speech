document.addEventListener('DOMContentLoaded', () => {
    const terminalOutput = document.getElementById('terminal-output');
    const userInput = document.getElementById('user-input');

    let sessionId = 'session_' + Math.random().toString(36).substr(2, 9);

    function addLog(text, type = 'system') {
        const entry = document.createElement('div');
        entry.className = `log-entry ${type}`;

        if (type === 'user') {
            entry.textContent = `> YOU: ${text}`;
        } else if (type === 'model') {
            entry.textContent = `> MINDSTREAM: ${text}`;
        } else {
            entry.textContent = `> ${text}`;
        }

        terminalOutput.appendChild(entry);
        terminalOutput.scrollTop = terminalOutput.scrollHeight;
    }

    async function sendMessage(message) {
        if (!message.trim()) return;

        addLog(message, 'user');
        userInput.value = '';
        userInput.disabled = true;

        try {
            const response = await fetch('/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    message: message,
                    session_id: sessionId
                })
            });

            const data = await response.json();

            if (data.error) {
                addLog(`ERROR: ${data.error}`, 'system');
            } else {
                addLog(data.response, 'model');
            }
        } catch (error) {
            addLog(`CONNECTION ERROR: ${error.message}`, 'system');
        } finally {
            userInput.disabled = false;
            userInput.focus();
        }
    }

    userInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            sendMessage(userInput.value);
        }
    });

    // Initial focus
    userInput.focus();
});
