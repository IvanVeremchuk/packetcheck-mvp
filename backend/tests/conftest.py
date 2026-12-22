"""Dummy keys, set before main and utils are imported, so the tests run offline without a .env file."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("OPENROUTER_API_KEY", "test")
os.environ.setdefault("ABUSE_IP_KEY", "test")
