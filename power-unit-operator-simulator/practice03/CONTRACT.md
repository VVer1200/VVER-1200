# TCP journal exchange
Sender → receiver, loopback 127.0.0.1:5050. Four-byte unsigned big-endian length, then UTF-8 JSON, 1–4096 bytes. Buffer incomplete reads. EOF between frames is normal; EOF inside a frame is an error. Invalid length or JSON closes the connection. Peer closure stops sending; no automatic replay. Only synthetic journal entries are used.
