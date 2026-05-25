import paramiko, sys, time

host = 'connect.westb.seetacloud.com'
port = 46029
user = 'root'
pw = 'ucsTRZxlW+84'

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect(host, port=port, username=user, password=pw, timeout=30)

# Use a persistent channel
chan = c.get_transport().open_session()
chan.exec_command('export PATH=/root/miniconda3/bin:$PATH && cd /root/CosyVoice-main && pip install -r requirements.txt 2>&1')

while not chan.exit_status_ready():
    if chan.recv_ready():
        data = chan.recv(4096).decode('utf-8', errors='replace')
        print(data, end='', flush=True)
    if chan.recv_stderr_ready():
        data = chan.recv_stderr(4096).decode('utf-8', errors='replace')
        print(data, end='', flush=True)
    time.sleep(0.5)

# Drain remaining
while chan.recv_ready():
    print(chan.recv(4096).decode('utf-8', errors='replace'), end='', flush=True)
while chan.recv_stderr_ready():
    print(chan.recv_stderr(4096).decode('utf-8', errors='replace'), end='', flush=True)

print(f'\nExit code: {chan.recv_exit_status()}')
c.close()
