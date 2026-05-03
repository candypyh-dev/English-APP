import os
from flask import Flask, render_template

# 取得目前檔案所在的目錄，並定位到專案根目錄
base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
template_dir = os.path.join(base_dir, 'templates')
static_dir = os.path.join(base_dir, 'static')

app = Flask(__name__, template_folder=template_dir, static_folder=static_dir)

@app.route('/')
def index():
    return render_template('index.html')

# Vercel 不需要 app.run()，但保留這段以便本地測試
if __name__ == '__main__':
    app.run(debug=True)
