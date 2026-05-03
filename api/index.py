from flask import Flask, render_template
import os

app = Flask(__name__, 
            template_folder='../templates', 
            static_folder='../static')

@app.route('/', defaults={'path': ''})
@app.route('/<path:path>')
def catch_all(path):
    return render_template('index.html')

# This is the line that Vercel looks for
app = app
