"""Builds src/icons.js from Microsoft's Fluent UI System Icons (MIT). Usage: icons.py <package/icons dir> <out>"""
import json, re, sys, pathlib
names = dict(menu="navigation", inbox="mail_inbox", reply="arrow_reply", replyAll="arrow_reply_all", forward="arrow_forward",
  archive="archive", remove="delete", restore="delete_arrow_back", flag="star", unread="mail_unread", read="mail_read", search="search", compose="compose",
  send="send", folder="folder", drafts="drafts", pane="panel_right", done="checkmark",
  attach="attach", back="arrow_left", junk="mail_prohibited", chevron="chevron_down", image="image_off", window="window_new", settings="settings", classic="arrow_undo", more="more_horizontal", move="folder_arrow_right",
  print="print", save="arrow_download", calendar="calendar_ltr", contacts="people", tasks="task_list_square_ltr", wrench="wrench", keyboard="keyboard",
  filter="filter",
  sync="arrow_sync", later="calendar_clock", snooze="snooze", sendLater="send_clock",
  bold="text_bold", italic="text_italic", underline="text_underline", color="text_color", bullets="text_bullet_list_ltr",
  numbers="text_number_list_ltr", link="link", picture="image", dismiss="dismiss", signature="signature",
  selectAll="select_all_on", allRead="mail_read_multiple")
out = {}
for k, n in names.items():
    out[k] = re.search(r"<svg[^>]*>(.*)</svg>", pathlib.Path(sys.argv[1], f"{n}_20_regular.svg").read_text(), re.S)[1]
out["flagOn"] = re.search(r"<svg[^>]*>(.*)</svg>", pathlib.Path(sys.argv[1], "star_20_filled.svg").read_text(), re.S)[1]
pathlib.Path(sys.argv[2]).write_text("// Fluent UI System Icons, (c) Microsoft Corporation, MIT license.\nconst ICONS = " +
  json.dumps({k: re.findall(r' d="([^"]+)"', v) for k, v in out.items()}, indent=1) + ";\n")
